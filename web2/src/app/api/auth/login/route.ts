import { NextRequest, NextResponse } from 'next/server'
import { LOGIN_UNEXPECTED_ERROR, loginErrorMessage, loginInputError } from '@/lib/authRules'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const fail = (error: string, status: number) => reply({ success: false, error }, status)

const strapi = (path: string, init: RequestInit) =>
  fetch(STRAPI_API + path, { ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) })

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const identifier: unknown = body?.identifier
  const password: unknown = body?.password
  if (typeof identifier !== 'string' || typeof password !== 'string' || identifier.length > 256 || password.length > 256) {
    return fail('Lütfen kullanıcı adınızı girin', 400)
  }
  const invalid = loginInputError(identifier, password)
  if (invalid) return fail(invalid, 400)

  // Like mobile: the identifier goes to Strapi trimmed, otherwise exactly as typed.
  const res = await strapi('/auth/local', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: identifier.trim(), password }),
  }).catch(() => null)
  const data = await res?.json().catch(() => null)

  // Only a 4xx answer is about the credentials; everything else that is not a session is an outage.
  if (res && res.status >= 400 && res.status < 500) {
    return fail(loginErrorMessage(data?.error?.message), res.status === 429 ? 429 : 401)
  }
  if (!res?.ok || typeof data?.jwt !== 'string' || !data.jwt || !data.user?.id) return fail(LOGIN_UNEXPECTED_ERROR, 503)

  // Genişletilmiş kullanıcı bilgisini çek; alınamazsa giriş yanıtındaki kullanıcıyla devam edilir
  let fullUser = data.user
  try {
    const meRes = await strapi('/users/me', { headers: { Authorization: `Bearer ${data.jwt}` } })
    const me = meRes.ok ? await meRes.json() : null
    if (me?.id) fullUser = me
  } catch {}

  // Strapi'de name + surname alanları var
  const name = fullUser.name || ''
  const surname = fullUser.surname || ''
  const displayName = [name, surname].filter(Boolean).join(' ') || fullUser.username

  return reply({
    success: true,
    jwt: data.jwt,
    user: {
      id: fullUser.id,
      username: fullUser.username,
      email: fullUser.email,
      name: displayName,
      firstName: name,
      lastName: surname,
      phone: fullUser.phone || '',
      adress: fullUser.adress || '',
    },
  })
}
