import { telafiPlan, telafiRight, telafiRoot } from '@/lib/telafi'
import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'

const FIELDS =
  '/appointments?populate[user][fields][0]=id&populate[service][fields][0]=name&populate[service][fields][1]=id&populate[vehicle][fields][0]=id' +
  '&populate[replacedByAppointment][fields][0]=id&populate[createdFromAppointment][fields][0]=id' +
  '&populate[createdFromAppointment][fields][1]=paymentMethod&populate[createdFromAppointment][fields][2]=total_price'
const REMINDER = '&filters[hidden_by_user][$ne]=true&sort=updatedAt:desc&pagination[pageSize]=40'
// The current Strapi find ignores filters[id] and answers with every row; the chain root is
// therefore resolved from this same actor-filtered response (no second fetch).
const DETAIL = (id: number) => '&filters[id][$eq]=' + id + '&includeArchived=true'

function describe(a: any, rows: any[]) {
  const right = telafiRight(a, Date.now(), telafiRoot(a, rows), rows)
  if (!right) return null
  const service = a.service?.data || a.service
  return {
    id: Number(a.id),
    service: service?.attributes?.name || service?.name || 'Oto y\u0131kama',
    vehicleId: Number((a.vehicle?.data || a.vehicle)?.id) || null,
    ...right,
  }
}

// GET /api/user/telafi            -> the right that expires first
// GET /api/user/telafi?id=1       -> that appointment's right with its scenario
// ...&serviceId=&vehicleId=&keys=a,b&net=300 -> also a quote for the selection
export async function GET(request: NextRequest) {
  const jwt = getJwtFromRequest(request)
  if (!jwt) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const params = new URL(request.url).searchParams
  const originId = params.has('id') ? Number(params.get('id')) : 0
  if (params.has('id') && !(Number.isSafeInteger(originId) && originId > 0))
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  const headers = { 'Cache-Control': 'private, no-store' }
  try {
    const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()
    const options = {
      cache: 'no-store', redirect: 'error',
      headers: { Authorization: 'Bearer ' + jwt },
    } as const
    const [me, r] = await Promise.all([
      fetch(base + '/users/me', options),
      fetch(base + FIELDS + (originId ? DETAIL(originId) : REMINDER), options),
    ])
    if (!me.ok) return NextResponse.json({ error: 'Unauthorized' }, { status: me.status, headers })
    const userId = Number((await me.json()).id)
    if (!Number.isSafeInteger(userId) || userId < 1)
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers })
    if (!r.ok) return NextResponse.json({ error: 'Unavailable' }, { status: r.status })
    const raw = await r.json()
    const rows = Array.isArray(raw) ? raw : raw.data
    if (!Array.isArray(rows)) throw Error()
    // An owner may also see customers' appointments in this response.
    const list = rows.map((row: any) => ({ ...row, ...row.attributes }))
      .filter((row: any) => Number(row.user?.data?.id ?? row.user?.id) === userId)

    if (!originId) {
      const rights = list
        .flatMap((a: any) => describe(a, list) || [])
        .filter((right: NonNullable<ReturnType<typeof describe>>) => right.source !== 'servis_iptal')
        .sort((a: any, b: any) => (a.deadline || Infinity) - (b.deadline || Infinity))
      return NextResponse.json({ data: rights[0] || null }, { headers })
    }

    const origin = list.find((a: any) => Number(a.id) === originId)
    if (!origin) return NextResponse.json({ data: null }, { headers })
    // Root resolved from the same customer-owned list; unverifiable → null and the quote fails closed.
    const root = telafiRoot(origin, list)
    const right = describe(origin, list)
    if (!right) return NextResponse.json({ data: null }, { headers })
    const own = telafiPlan(origin, {
      serviceId: Number(right.serviceId),
      vehicleId: Number(right.vehicleId),
      keys: right.keys,
      net: 0,
      campaign: false,
    }, Date.now(), root, list)
    const plan = params.has('serviceId')
      ? telafiPlan(origin, {
          serviceId: Number(params.get('serviceId')),
          vehicleId: Number(params.get('vehicleId')),
          keys: (params.get('keys') || '').split(',').filter(Boolean),
          net: Number(params.get('net')),
          campaign: params.get('campaign') === '1',
        }, Date.now(), root, list)
      : null
    const quote =
      plan &&
      ('error' in plan
        ? { error: plan.error }
        : {
            scenario: plan.scenario,
            locked: plan.locked,
            sameSet: plan.sameSet,
            free: plan.free,
            credit: plan.credit,
            diff: plan.diff,
            payable: plan.payable,
          })
    return NextResponse.json(
      {
        data: {
          ...right,
          paymentMethod: 'error' in own ? null : own.paymentMethod,
          credit: 'error' in own ? right.credit : own.credit,
          scenario: 'error' in own ? null : own.scenario,
          locked: 'error' in own ? false : own.locked,
          quote,
        },
      },
      { headers },
    )
  } catch {
    return NextResponse.json({ error: 'Unavailable' }, { status: 500 })
  }
}
