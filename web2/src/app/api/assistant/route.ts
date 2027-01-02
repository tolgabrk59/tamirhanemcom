import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'
import { chatBody } from '@/lib/assistantRules'

const headers = { 'Cache-Control': 'private, no-store' }
const fail = (status: number, error: string) => NextResponse.json({ success: false, error }, { status, headers })

// POST /api/assistant { text, media } -> Strapi POST /assistant/chat (the user id is taken from the session there).
export async function POST(request: NextRequest) {
  const jwt = getJwtFromRequest(request)
  if (!jwt) return fail(401, 'Asistanı kullanmak için giriş yapmalısınız.')
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return fail(400, 'Geçersiz istek')
  }
  const body = chatBody(raw)
  if (!body) return fail(400, 'Geçersiz istek')
  try {
    const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()
    const r = await fetch(base + '/assistant/chat', {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.any([request.signal,AbortSignal.timeout(95000)]),
    })
    const data = await r.json().catch(() => null)
    if (!r.ok || !data?.success)
      return fail(r.ok ? 502 : r.status, typeof data?.error === 'string' ? data.error : 'Asistan yanıt veremedi')
    return NextResponse.json(
      {
        success: true,
        response: typeof data.response === 'string' ? data.response : '',
        tool_used: typeof data.tool_used === 'string' ? data.tool_used : null,
      },
      { headers },
    )
  } catch {
    return fail(503, 'Asistan yanıt veremedi')
  }
}
