import { NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { pointValid } from '@/lib/favoriteRules'

const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/+$/, '')
const reply = (data: object, status = 200) => NextResponse.json(data, { status, headers: {'Cache-Control':'private, no-store'} })
const fail = (status: number) => reply({success:false, message:'Yol mesafesi alınamadı.'}, status)

// Public service coordinates come from Strapi, never from a browser-supplied destination.
export async function POST(request: Request) {
  const {latitude, longitude, ids} = await request.json().catch(() => null) ?? {}
  if (!pointValid(latitude,longitude) || !Array.isArray(ids) || ids.length < 1 || ids.length > 25 ||
    new Set(ids).size !== ids.length || !ids.every(id => Number.isSafeInteger(id) && id > 0)) return fail(400)
  const limited = await rateLimit(request, 'public')
  if (limited) return limited
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10000)])
  const options = {signal, cache:'no-store', redirect:'error'} as const
  try {
    const filters = new URLSearchParams({'fields[0]':'latitude','fields[1]':'longitude','pagination[pageSize]':'25'})
    ids.forEach((id,i) => filters.set('filters[id][$in][' + i + ']', String(id)))
    const response = await fetch(base + '/services?' + filters, options)
    if (!response.ok) return fail(response.status)
    const rows = (await response.json())?.data
    if (!Array.isArray(rows)) return fail(502)
    const points = new Map<number,string>()
    for (const row of rows) {
      if (!ids.includes(row?.id)) continue
      const s = row.attributes || row
      const lat = Number(s.latitude), lng = Number(s.longitude)
      if (pointValid(lat,lng)) points.set(row.id,lat.toFixed(5) + ',' + lng.toFixed(5))
    }
    const found = ids.filter(id => points.has(id))
    if (!found.length) return reply({success:true,data:[]})
    const query = new URLSearchParams({
      origins: latitude.toFixed(4) + ',' + longitude.toFixed(4),
      destinations: found.map(id => points.get(id)).join('|'),
    })
    const result = await fetch(base + '/distance-matrix?' + query,options)
    if (!result.ok) return fail(result.status)
    const {durations} = await result.json()
    if (!Array.isArray(durations) || durations.length !== found.length) return fail(502)
    return reply({success:true,data:found.map((id,i) => {
      const value = durations[i]
      const km = value?.km, minutes = value?.minutes
      return {id, destination:points.get(id), km:Number.isFinite(km) && km >= 0 ? km : null,
        minutes:Number.isFinite(minutes) && minutes >= 0 ? Math.max(1,minutes) : null}
    })})
  } catch { return fail(signal.aborted ? 504 : 502) }
}
