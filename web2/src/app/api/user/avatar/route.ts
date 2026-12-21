import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'
import { avatarError } from '@/lib/profileRules'

export const dynamic = 'force-dynamic'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()
const STRAPI_ORIGIN = STRAPI_API.replace(/\/api\/?$/, '')

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status })

async function currentUserId(jwt: string): Promise<number | null> {
  const res = await fetch(`${STRAPI_API}/users/me`, {
    headers: { Authorization: `Bearer ${jwt}` },
    cache: 'no-store',
  })
  if (!res.ok) return null
  const me = await res.json()
  return Number.isInteger(me?.id) ? me.id : null
}

async function setAvatar(jwt: string, userId: number, avatar: number | null) {
  const res = await fetch(`${STRAPI_API}/users/${userId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ avatar }),
  })
  if (res.ok) return null
  const err = await res.json().catch(() => ({}))
  return { message: err?.error?.message as string | undefined, status: res.status }
}

// POST /api/user/avatar — profil fotoğrafı yükle (multipart, alan adı: files)
export async function POST(request: NextRequest) {
  try {
    const jwt = getJwtFromRequest(request)
    if (!jwt) return fail('Oturum bilgisi bulunamadı', 401)

    const form = await request.formData()
    const picked = form.get('files')
    const file = picked instanceof File ? picked : null
    const invalid = avatarError(file)
    if (invalid || !file) return fail(invalid || 'Fotoğraf yüklenemedi', 400)

    const userId = await currentUserId(jwt)
    if (!userId) return fail('Oturum bilgisi bulunamadı', 401)

    const upload = new FormData()
    upload.append('files', file)
    const uploadRes = await fetch(`${STRAPI_API}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}` },
      body: upload,
    })
    const uploaded = await uploadRes.json().catch(() => null)
    const fileId = Array.isArray(uploaded) ? uploaded[0]?.id : null
    if (!uploadRes.ok || !fileId) return fail('Fotoğraf yüklenemedi', uploadRes.ok ? 502 : uploadRes.status)

    const failed = await setAvatar(jwt, userId, fileId)
    if (failed) return fail(failed.message || 'Profil fotoğrafı güncellenemedi', failed.status)

    const url = String(uploaded[0]?.url || '')
    return NextResponse.json({
      success: true,
      avatar: url && !url.startsWith('http') ? `${STRAPI_ORIGIN}${url}` : url,
      message: 'Profil fotoğrafınız güncellendi!',
    })
  } catch {
    return fail('Sunucu hatası', 500)
  }
}

// DELETE /api/user/avatar — profil fotoğrafını kaldır
export async function DELETE(request: NextRequest) {
  try {
    const jwt = getJwtFromRequest(request)
    if (!jwt) return fail('Oturum bilgisi bulunamadı', 401)

    const userId = await currentUserId(jwt)
    if (!userId) return fail('Oturum bilgisi bulunamadı', 401)

    const failed = await setAvatar(jwt, userId, null)
    if (failed) return fail(failed.message || 'Profil fotoğrafı kaldırılamadı', failed.status)

    return NextResponse.json({ success: true, message: 'Profil fotoğrafınız kaldırıldı!' })
  } catch {
    return fail('Sunucu hatası', 500)
  }
}
