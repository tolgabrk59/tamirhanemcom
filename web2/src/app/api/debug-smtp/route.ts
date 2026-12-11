import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  // Sadece geliştirme ortamında kullanılabilir; production'da SMTP bilgilerini ifşa etmemek için 404.
  if (process.env.NODE_ENV === 'production') {
    return new NextResponse('Not Found', { status: 404 })
  }
  return NextResponse.json({
    SMTP_HOST: process.env.SMTP_HOST || 'YOK',
    SMTP_PORT: process.env.SMTP_PORT || 'YOK',
    SMTP_USER: process.env.SMTP_USER || 'YOK',
    SMTP_PASS: process.env.SMTP_PASS ? 'VAR' : 'YOK',
    ADMIN_NOTIFY_EMAIL: process.env.ADMIN_NOTIFY_EMAIL || 'YOK',
  })
}
