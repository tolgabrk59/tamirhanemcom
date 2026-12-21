import {bankLink} from '@/lib/paymentReturn'
import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'

const headers = { 'Cache-Control': 'private, no-store' }
const fail = (status: number, error: string) => NextResponse.json({ error }, { status, headers })

function tokenUserId(jwt: string): number {
  try {
    return Number(JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8')).id) || 0
  } catch {
    return 0
  }
}

// GET /api/payment/status?id=<pending payment>      -> { status, appointmentId, error, amount }
// GET /api/payment/status?appointment=<appointment> -> { payment_status } of the caller's own appointment
export async function GET(request: NextRequest) {
  const jwt = getJwtFromRequest(request)
  if (!jwt) return fail(401, 'Unauthorized')
  const params = new URL(request.url).searchParams
  const key = params.has('appointment') ? 'appointment' : 'id'
  const value = params.get(key) || ''
  if (!/^[1-9]\d{0,14}$/.test(value)) return fail(400, 'Invalid id')
  try {
    const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()
    const r = await fetch(base + (key === 'id' ? '/payment/pending/' : '/appointments/') + value, {
      cache: 'no-store', redirect: 'error',
      headers: { Authorization: 'Bearer ' + jwt },
      signal: AbortSignal.timeout(8000),
    })
    if (!r.ok) return fail(r.status, 'Unavailable')
    const raw = await r.json()
    if (key === 'id') {
      const amount = Number(raw?.amount)
      return NextResponse.json(
        {
          redirectUrl: raw?.status === 'pending' ? bankLink(raw.redirectUrl) : null,
          status: String(raw?.status || ''),
          appointmentId: Number(raw?.appointmentId) || null,
          error: typeof raw?.error === 'string' ? raw.error : null,
          amount: raw?.amount != null && Number.isFinite(amount) ? amount : null,
        },
        { headers },
      )
    }
    // GET /appointments/:id answers with the bare record; the wrapped forms are read too.
    const a = raw?.data?.attributes || raw?.data || raw || {}
    const owner = a.user?.data || a.user
    // Strapi also lets a business read its customers' appointments; here only the customer's own counts.
    if (Number(raw?.data?.id ?? a.id) !== Number(value) || !owner?.id || Number(owner.id) !== tokenUserId(jwt)) return fail(404, 'Not found')
    return NextResponse.json({ payment_status: typeof a.payment_status === 'string' ? a.payment_status : null }, { headers })
  } catch {
    return fail(502, 'Unavailable')
  }
}
