import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'
import { vehicleError, vehiclePayload } from '@/lib/profileRules'
import { serverVehicleError } from '@/lib/vehicleRules'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

const validId = (id: string) => /^[1-9]\d*$/.test(id)

// PUT /api/user/vehicles/:id — araç güncelle
export async function PUT(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { jwt: bodyJwt, ...vehicleData } = await request.json()
    const jwt = getJwtFromRequest(request) || bodyJwt
    if (!jwt) return NextResponse.json({ success: false, error: 'jwt gerekli' }, { status: 400 })
    if (!validId(params.id)) return NextResponse.json({ success: false, error: 'Geçersiz araç' }, { status: 400 })

    const invalid = vehicleError(vehicleData)
    if (invalid) return NextResponse.json({ success: false, error: invalid }, { status: 400 })

    const res = await fetch(`${STRAPI_API}/vehicles/${params.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
      body: JSON.stringify({ data: vehiclePayload(vehicleData, true) }),
    })

    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      return NextResponse.json(
        { success: false, error: serverVehicleError(data?.error?.message, data?.error?.details?.code, 'Güncelleme başarısız'), code: data?.error?.details?.code },
        { status: res.status }
      )
    }
    return NextResponse.json({ success: true, data })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}

// DELETE /api/user/vehicles/:id — araç sil
export async function DELETE(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const jwt = getJwtFromRequest(request)
    if (!jwt) return NextResponse.json({ success: false, error: 'jwt gerekli' }, { status: 400 })
    if (!validId(params.id)) return NextResponse.json({ success: false, error: 'Geçersiz araç' }, { status: 400 })

    const res = await fetch(`${STRAPI_API}/vehicles/${params.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${jwt}` },
    })

    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      return NextResponse.json(
        { success: false, error: data?.error?.message || 'Silinemedi' },
        { status: res.status }
      )
    }
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}
