import { NextResponse } from 'next/server'

const STRAPI_API_URL = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()
const STRAPI_TOKEN = process.env.STRAPI_API_TOKEN

export const dynamic = 'force-dynamic'

// Public name of a reviewer, mobile yorumcuAdi: "Tolga Berk" → "Tolga B.". The backend fills an empty
// `name` with the username, so a name equal to the username counts as no name: it never leaves the server.
function reviewerName(profile: { name?: unknown; surname?: unknown; username?: unknown } | null | undefined): string {
  const clean = (value: unknown) => typeof value === 'string' ? value.trim() : ''
  const name = clean(profile?.name)
  const surname = clean(profile?.surname)
  if (!name || name === clean(profile?.username)) return 'Müşteri'
  return surname ? `${name} ${surname.charAt(0).toLocaleUpperCase('tr-TR')}.` : name
}

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    if (!/^[1-9]\d*$/.test(params.id)) return NextResponse.json({success:false},{status:400})
    const auth = request.headers.get('authorization')
    const authorization = auth?.startsWith('Bearer ') ? auth : STRAPI_TOKEN ? 'Bearer ' + STRAPI_TOKEN : ''
    if (!authorization) {
      return NextResponse.json({ success: false, error: 'API token yok' }, { status: 500 })
    }

    const before = new URL(request.url).searchParams.get('before')
    if (before !== null && !/^[1-9]\d{0,14}$/.test(before)) return NextResponse.json({success:false},{status:400})
    const url = `${STRAPI_API_URL}/ratings?filters[service][id][$eq]=${params.id}&pagination[pageSize]=100&sort=id:desc` + (before ? '&filters[id][$lt]=' + before : '')

    const response = await fetch(url, {
      headers: { Authorization: authorization },
      cache: 'no-store', redirect: 'error',
    })

    if (!response.ok) {
      return NextResponse.json({ success: false, error: 'Yorumlar alınamadı' }, { status: 500 })
    }

    const strapiData = await response.json()
    const items = strapiData.data || []

    const reviews = items.map((item: any) => {
      const record = item.attributes ?? item
      const author = record.user?.data ?? record.user
      const profile = author?.attributes ?? author
      return {
        id: item.id,
        value: record.value ?? null,
        comment: record.comment || null,
        user: author?.id ? { id: author.id, name: reviewerName(profile) } : null,
        createdAt: record.createdAt ?? null,
      }
    })
    return NextResponse.json({ success: true, data: reviews, next: items.length === 100 ? items[99].id : null }, {headers:{'Cache-Control':'private, no-store'}})
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Yorumlar yüklenemedi' }, { status: 500 })
  }
}
