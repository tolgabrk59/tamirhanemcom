import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'
import { mediaUrl, vehicleImageError } from '@/lib/vehicleRules'

export const dynamic = 'force-dynamic'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()
const STRAPI_ORIGIN = STRAPI_API.replace(/\/api\/?$/, '')

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status })

// POST /api/user/vehicles/:id/image — vehicle photo (multipart, field: files): upload, then link to the vehicle
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params
  try {
    const jwt = getJwtFromRequest(request)
    if (!jwt) return fail('Oturum bilgisi bulunamadı', 401)
    if (!/^[1-9]\d*$/.test(params.id)) return fail('Geçersiz araç', 400)

    const form = await request.formData()
    const picked = form.get('files')
    const file = picked instanceof File ? picked : null
    const invalid = vehicleImageError(file)
    if (invalid || !file) return fail(invalid || 'Fotoğraf yüklenemedi', 400)

    // Ownership is checked before anything is stored
    const owned = await fetch(`${STRAPI_API}/vehicles/${params.id}`, {
      headers: { Authorization: `Bearer ${jwt}` },
      cache: 'no-store',
    })
    if (!owned.ok) return fail('Araç bulunamadı', owned.status)

    const upload = new FormData()
    upload.append('files', file, file.name || 'vehicle.jpg')
    const uploadRes = await fetch(`${STRAPI_API}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}` },
      body: upload,
    })
    const uploaded = await uploadRes.json().catch(() => null)
    const fileId = Array.isArray(uploaded) ? uploaded[0]?.id : null
    if (!uploadRes.ok || !fileId) return fail('Fotoğraf yüklenemedi', uploadRes.ok ? 502 : uploadRes.status)

    const res = await fetch(`${STRAPI_API}/vehicles/${params.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
      body: JSON.stringify({ data: { vehicleImage: fileId } }),
    })
    if (!res.ok) return fail('Fotoğraf araca eklenemedi', res.status)
    return NextResponse.json({ success: true, image: mediaUrl(uploaded[0], STRAPI_ORIGIN) })
  } catch {
    return fail('Sunucu hatası', 500)
  }
}
