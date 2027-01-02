import { NextRequest, NextResponse } from 'next/server'
import { CAMPAIGN_POPULATE, normalizeCampaign, serviceCampaigns, visibleCampaigns, type PlatformCampaign } from '@/lib/campaignRules'

const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')
const TYPES = ['all', 'industrial', 'car_wash', 'roadside', 'car_rental']
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

// Mobile Campaigns.tsx list: same populate and sort, service type filter unless "all".
export async function GET(req: NextRequest) {
  const tip = req.nextUrl.searchParams.get('tip') || 'all'
  if (!TYPES.includes(tip)) return reply({ message: 'Geçersiz servis tipi' }, 400)
  const auth = req.headers.get('authorization') || ''
  const service = req.nextUrl.searchParams.get('serviceId')
  if (service !== null && !/^[1-9]\d{0,14}$/.test(service)) return reply({ message: 'Geçersiz işletme.' },400)
  // The service dialog is public: the backend find is auth:false and campaigns are public content.
  // A signed-in visitor's token still goes upstream, a guest sends none.
  const populate = service ? 'populate[campaign_image]=*&populate[service][populate]=ProfilePicture' : CAMPAIGN_POPULATE
  try {
    const r = await fetch(
      base + '/campaigns?' + populate + '&sort=createdAt:desc' + (service || tip === 'all' ? '' : '&filters[service_type_filter][$eq]=' + tip),
      { cache: 'no-store', redirect: 'error', headers: auth.startsWith('Bearer ') ? { Authorization: auth } : {}, signal: AbortSignal.any([req.signal,AbortSignal.timeout(10000)]) },
    )
    const body = await r.json().catch(() => ({}))
    if (!r.ok) return reply({ message: 'Kampanyalar alınamadı.' }, r.status)
    if (body?.error || !Array.isArray(body?.data)) return reply({ message: 'Kampanya listesi okunamadı.' },502)
    // Strapi find returns raw records and ignores the requested service filter.
    const rows = body.data.map(normalizeCampaign).filter((c: PlatformCampaign | null) => !!c)
    return reply({ data: service ? serviceCampaigns(rows, Number(service)) : visibleCampaigns(rows, tip) })
  } catch {
    return reply({ message: 'Servise ulaşılamadı.' }, 502)
  }
}
