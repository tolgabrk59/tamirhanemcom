import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')
const headers = { 'Cache-Control': 'private, no-store' }
const completedStatuses = new Set(['tamamlandi', 'tamamlandı', 'completed'])

async function read(path: string, signal: AbortSignal, jwt?: string) {
  const response = await fetch(STRAPI_API + '/' + path, {
    cache: 'no-store', redirect: 'error', signal,
    headers: jwt ? { Authorization: 'Bearer ' + jwt } : {},
  })
  if (!response.ok) throw new Error('Source unavailable')
  const raw = await response.json()
  if (!raw || raw.error || raw.success === false) throw new Error('Invalid response')
  return raw
}

async function appointmentStats(jwt: string, signal: AbortSignal, serviceId: string | null) {
  const userId = serviceId ? null : Number((await read('users/me', signal, jwt)).id)
  if (!serviceId && (!Number.isSafeInteger(userId) || !userId)) return null
  const scope = serviceId ? '&serviceId=' + serviceId : ''
  const ids = new Set<string>()
  let appointments = 0
  let completed: number | null = 0
  let total: number | undefined
  // Strapi checks service ownership but may also include the owner’s personal appointments.
  for (let page = 1; page <= 20; page++) {
    const raw = await read('appointments?includeArchived=true&sort=id:desc&pagination[pageSize]=100&pagination[page]=' + page + scope, signal, jwt)
    const rows = Array.isArray(raw) ? raw : raw.data
    if (!Array.isArray(rows)) return null
    for (const row of rows) {
      const id = String(row?.id ?? row?.documentId ?? '')
      if (!id || ids.has(id)) return null
      ids.add(id)
      const item = row.attributes ?? row
      const relation = serviceId ? item.service : item.user
      const relatedId = relation?.data?.id ?? relation?.id ?? relation
      if (!Number.isSafeInteger(Number(relatedId)) || Number(relatedId) < 1) return null
      if (serviceId ? String(relatedId) !== serviceId : Number(relatedId) !== userId) continue
      if (serviceId ? item.hidden_by_service : item.hidden_by_user) continue
      appointments++
      const status = item.status
      if (typeof status !== 'string' || !status.trim()) completed = null
      else if (completed !== null && !item.noShowMarkedAt && completedStatuses.has(status.trim().toLowerCase())) completed++
    }
    const pagination = raw.meta?.pagination
    if (!pagination) return page === 1 ? { appointments, completed } : null
    if (!Number.isSafeInteger(pagination.total) || (pagination.page != null && pagination.page !== page)) return null
    total ??= pagination.total
    if (total !== pagination.total || ids.size > pagination.total) return null
    if (ids.size === total) return { appointments, completed }
    if (!rows.length) return null
  }
  return null
}

async function walletBalance(jwt: string, signal: AbortSignal) {
  const config = await read('app-config', signal)
  if (config.features?.paymentMode !== 'enabled') return null
  const raw = await read('wallets/me', signal, jwt)
  const wallet = raw.data?.attributes ?? raw.data ?? raw
  const amount = wallet.balance
  if (typeof amount !== 'number' && (typeof amount !== 'string' || !/^-?\d+(\.\d+)?$/.test(amount.trim()))) return null
  if (!Number.isFinite(Number(amount)) || (wallet.currency && wallet.currency !== 'TRY')) return null
  return Number(amount).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export async function GET(request: NextRequest) {
  const jwt = getJwtFromRequest(request)
  if (!jwt) return NextResponse.json({ success: false }, { status: 401, headers })

  const serviceId = request.nextUrl.searchParams.get('serviceId')
  if (serviceId !== null && !/^[1-9]\d{0,14}$/.test(serviceId)) {
    return NextResponse.json({ success: false }, { status: 400, headers })
  }
  const signal = AbortSignal.timeout(10000)
  const [counts, balance] = await Promise.all([
    appointmentStats(jwt, signal, serviceId).catch(() => null),
    walletBalance(jwt, signal).catch(() => null),
  ])
  const stats = {
    appointments: counts?.appointments ?? null,
    completed: counts?.completed ?? null,
    points: null,
    balance,
  }
  return NextResponse.json({ success: true, stats }, { headers })
}
