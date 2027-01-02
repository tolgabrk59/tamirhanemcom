import { NextRequest, NextResponse } from 'next/server'
import { isActiveCampaign, normalizeCampaign } from '@/lib/campaignRules'

const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

// The core findOne only checks publication. A shared URL also needs the active window.
export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params
  if (!/^[1-9]\d{0,14}$/.test(id)) return reply({ message: 'Geçersiz kampanya' }, 400)
  const auth = req.headers.get('authorization') || ''
  try {
    const r = await fetch(base + '/campaigns/' + id + '?populate[campaign_image]=*&populate[service][populate][0]=ProfilePicture&populate[service][populate][1]=categories', {
      cache: 'no-store',
      redirect: 'error',
      headers: auth.startsWith('Bearer ') ? { Authorization: auth } : {},
      signal: AbortSignal.any([req.signal,AbortSignal.timeout(10000)]),
    })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) return reply({ message: r.status === 404 ? 'Kampanya bulunamadı.' : 'Kampanya alınamadı.' }, r.status)
    const campaign = normalizeCampaign(body?.data)
    if (body?.error || !campaign || campaign.id !== Number(id)) return reply({ message: 'Kampanya bilgisi okunamadı.' },502)
    if (!isActiveCampaign(campaign)) return reply({message:'Kampanya şu anda geçerli değil.'},404)
    return reply({ data: campaign })
  } catch {
    return reply({ message: 'Servise ulaşılamadı.' }, 502)
  }
}
