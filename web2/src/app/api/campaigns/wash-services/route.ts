import { NextRequest, NextResponse } from 'next/server'

const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

// Mobile AllDiscounts.tsx: businesses with their wash-home campaigns; the token personalises the list.
export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization') || ''
  try {
    const r = await fetch(base + '/wash-home-campaigns/services-with-campaigns', {
      cache: 'no-store',
      redirect: 'error',
      headers: auth.startsWith('Bearer ') ? { Authorization: auth } : {},
      signal: AbortSignal.any([req.signal,AbortSignal.timeout(15000)]),
    })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) return reply({ message: body.error?.message || 'İndirimli servisler yüklenirken hata oluştu' }, r.status)
    if (body?.error || body?.success === false || !Array.isArray(body?.data))
      return reply({message:'İndirimli servisler okunamadı.'},502)
    return reply({ data: body.data })
  } catch {
    return reply({ message: 'İndirimli servisler yüklenirken hata oluştu' }, 502)
  }
}
