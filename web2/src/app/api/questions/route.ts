import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'
import { sendEmail } from '@/lib/mailer'

export const dynamic = 'force-dynamic'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()
const ADMIN_EMAIL = process.env.ADMIN_NOTIFY_EMAIL || process.env.STRAPI_ADMIN_EMAIL || ''

// Mobile reference: app/(user)/QuestionsAndAnswers.tsx (GET /questions/my-questions, POST /questions/ask).
// Strapi: src/api/question/routes/custom-question.js, controllers/question.js.
const escapeHtml = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function strapiError(raw: any, fallback: string) {
  return {
    success: false,
    error: raw?.error?.message || raw?.message || fallback,
    code: typeof raw?.error?.details?.code === 'string' ? raw.error.details.code : undefined,
  }
}

// GET /api/questions  → kullanıcının soruları (Authorization: Bearer)
export async function GET(request: NextRequest) {
  try {
    const jwt = getJwtFromRequest(request)
    if (!jwt) return NextResponse.json({ success: false, error: 'jwt gerekli' }, { status: 401 })

    const res = await fetch(`${STRAPI_API}/questions/my-questions`, {
      headers: { Authorization: `Bearer ${jwt}` },
      cache: 'no-store',
    })
    const raw = await res.json().catch(() => null)
    if (!res.ok) return NextResponse.json(strapiError(raw, 'Sorular alınamadı'), { status: res.status })

    return NextResponse.json({ success: true, data: Array.isArray(raw?.data) ? raw.data : [] })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}

// POST /api/questions { serviceId, question } → questions/ask (Authorization: Bearer)
export async function POST(request: NextRequest) {
  try {
    const jwt = getJwtFromRequest(request)
    if (!jwt) return NextResponse.json({ success: false, error: 'Giriş gerekli' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const serviceId = Number(body?.serviceId)
    const question = typeof body?.question === 'string' ? body.question.trim() : ''
    if (!serviceId || !question) {
      return NextResponse.json({ success: false, error: 'Servis ve soru metni gereklidir' }, { status: 400 })
    }

    const res = await fetch(`${STRAPI_API}/questions/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
      body: JSON.stringify({ serviceId, question }),
      cache: 'no-store',
    })
    const raw = await res.json().catch(() => null)
    if (!res.ok) return NextResponse.json(strapiError(raw, 'Soru gönderilemedi'), { status: res.status })

    const saved = raw?.data || null
    if (ADMIN_EMAIL) {
      const serviceName = saved?.service?.name || saved?.service?.data?.attributes?.name || `#${serviceId}`
      const userName = saved?.customer?.username || saved?.customer?.data?.attributes?.username || ''
      await sendEmail(
        ADMIN_EMAIL,
        `TamirHanem — Yeni Soru: ${serviceName}`,
        `
          <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px">
            <h2 style="color:#d4a017;margin-bottom:4px">TamirHanem</h2>
            <p style="color:#666;font-size:13px;margin-bottom:20px">Yeni bir kullanıcı sorusu geldi</p>
            <table style="width:100%;border-collapse:collapse;font-size:14px">
              <tr>
                <td style="padding:10px 0;border-bottom:1px solid #eee;color:#888;width:120px">Kullanıcı</td>
                <td style="padding:10px 0;border-bottom:1px solid #eee;color:#111;font-weight:600">${escapeHtml(userName)}</td>
              </tr>
              <tr>
                <td style="padding:10px 0;border-bottom:1px solid #eee;color:#888">Servis</td>
                <td style="padding:10px 0;border-bottom:1px solid #eee;color:#111;font-weight:600">${escapeHtml(serviceName)}</td>
              </tr>
            </table>
            <div style="background:#f9f9f9;border-radius:10px;padding:16px;margin-top:20px">
              <div style="font-size:12px;color:#888;margin-bottom:6px;text-transform:uppercase;letter-spacing:.5px">Soru</div>
              <p style="color:#111;font-size:15px;line-height:1.6;margin:0">${escapeHtml(question)}</p>
            </div>
            <p style="color:#aaa;font-size:12px;margin-top:20px">
              Soru ID: ${saved?.id ?? '-'} · ${new Date().toLocaleString('tr-TR')}
            </p>
          </div>
        `
      ).catch(() => {})
    }

    return NextResponse.json({ success: true, data: saved, message: raw?.message || 'Sorunuz iletildi' })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}
