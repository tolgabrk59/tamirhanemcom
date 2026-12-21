import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'
import { TEXT, registrationFileError } from '@/lib/vehicleRules'

export const dynamic = 'force-dynamic'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status })

// POST /api/user/vehicles/:id/registration — registration document (multipart, field: file)
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params
  try {
    const jwt = getJwtFromRequest(request)
    if (!jwt) return fail('Oturum bilgisi bulunamadı. Lütfen tekrar giriş yapın.', 401)
    if (!/^[1-9]\d*$/.test(params.id)) return fail('Geçersiz araç', 400)

    const form = await request.formData()
    const picked = form.get('file')
    const file = picked instanceof File ? picked : null
    const invalid = registrationFileError(file)
    if (invalid || !file) return fail(invalid || TEXT.registrationMissing, 400)

    const upload = new FormData()
    // Mobile names the field "files.registrationDocument"; Strapi only reads "registrationDocument"
    upload.append('registrationDocument', file, file.name || 'registration.jpg')
    const res = await fetch(`${STRAPI_API}/vehicles/${params.id}/upload-registration`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}` },
      body: upload,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) return fail(data?.error?.message || 'Yükleme başarısız', res.status)
    return NextResponse.json({ success: true, isVerified: data?.data?.attributes?.isVerified === true })
  } catch {
    return fail(TEXT.registrationFailed, 500)
  }
}
