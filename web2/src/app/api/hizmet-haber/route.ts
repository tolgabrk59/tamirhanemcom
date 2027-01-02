import { NextRequest, NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { sendEmail } from '@/lib/mailer'
import { notifyMail, parseNotifyRequest, saveNotifyWaiter } from '@/lib/serviceNotify'

export const dynamic = 'force-dynamic'

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status, headers: { 'Cache-Control': 'no-store' } })

// POST /api/hizmet-haber { hizmet, iletisim, onay }: a coming-soon card's notify request. The record is the row in
// Strapi's "Hizmet Bekleme Listesi"; the mail is a copy for the business and is sent only after the row exists.
export async function POST(request: NextRequest) {
  const limited = await rateLimit(request, 'write')
  if (limited) return limited
  const body = await request.json().catch(() => null)
  if (body?.onay !== true) return fail('Devam etmek için onay kutusunu işaretleyin.', 400)
  const parsed = parseNotifyRequest(body)
  if (!parsed.ok) return fail(parsed.error, 400)
  const saved = await saveNotifyWaiter(parsed.service, parsed.contact)
  if (!saved.ok) return fail(saved.status === 400 && saved.message ? saved.message : 'Kayıt yapılamadı.', saved.status === 400 ? 400 : 502)
  const to = process.env.ADMIN_NOTIFY_EMAIL || process.env.STRAPI_ADMIN_EMAIL || ''
  if (to) {
    const mail = notifyMail(parsed.service, parsed.contact)
    const sent = await sendEmail(to, mail.subject, mail.html)
    if (!sent.success) console.error('[hizmet-haber] Kayıt yazıldı, bildirim postası gönderilemedi')
  }
  return NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } })
}
