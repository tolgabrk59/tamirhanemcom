import { NextRequest, NextResponse } from 'next/server'

const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')
// mobile PrivacySettings.tsx:179
const FAILED = 'Veri indirilemedi. destek@next-ai.com.tr adresinden manuel talep edebilirsiniz.'
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

// GET /api/user/export: the signed-in user's own data, same content as the mobile "Verilerimi İndir".
export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization') || ''
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth)) return reply({ message: 'Giriş yapın' }, 401)
  const get = (path: string, ms: number) =>
    fetch(base + path, { headers: { Authorization: auth }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(ms) })
  try {
    const me = await get('/users/me?populate=*', 10000)
    if (me.status === 401 || me.status === 403) return reply({ message: 'Giriş yapın' }, 401)
    if (!me.ok) return reply({ message: FAILED }, 502)
    const user = await me.json()
    const id = Number(user?.id)
    if (!Number.isSafeInteger(id) || id <= 0) return reply({ message: 'Giriş yapın' }, 401)
    const [apt, cons] = await Promise.allSettled([
      get(`/appointments?filters[user][id][$eq]=${id}&populate[0]=vehicle&populate[1]=service&pagination[limit]=100`, 15000)
        .then((r) => (r.ok ? r.json() : null)),
      get(`/user-consents?filters[user][id][$eq]=${id}&pagination[limit]=200`, 10000).then((r) => (r.ok ? r.json() : null)),
    ])
    // Strapi also lists the appointments of an owner's business; keep only the caller's own records.
    const own = (list: unknown) =>
      Array.isArray(list) ? list.filter((a) => Number(a?.user?.id ?? a?.attributes?.user?.data?.id) === id) : null
    const rawApt = apt.status === 'fulfilled' ? apt.value : null
    const appointments = Array.isArray(rawApt)
      ? own(rawApt)
      : rawApt && Array.isArray(rawApt.data)
        ? { ...rawApt, data: own(rawApt.data) }
        : null
    return reply({
      exportedAt: new Date().toISOString(),
      user,
      appointments,
      consents: cons.status === 'fulfilled' ? cons.value : null,
    })
  } catch {
    return reply({ message: FAILED }, 502)
  }
}
